# Veiln1ty

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-00a884)](https://developer.chrome.com/docs/extensions/mv3/)
[![Dependencies: Zero](https://img.shields.io/badge/Dependencies-Zero-202c33)](manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-54656f)](LICENSE)

A Manifest V3 extension for Chromium browsers that blurs sensitive WhatsApp Web elements and adds a manual or idle lock screen, for screen sharing and public use.

Blur is applied with pure CSS. The content script only toggles classes and custom properties on `document.documentElement`, so scrolling runs at the display's native refresh rate (60Hz, 120Hz, 144Hz and above) with no JavaScript work per frame.

## Features

| Feature | Behavior |
| :--- | :--- |
| Last messages preview | Blurs message snippets in the chat list. Enabled by default. |
| All messages in chat | Blurs message bubbles in the open conversation. Disabled by default, toggle with `Alt + X`. |
| Users / group names | Blurs contact names and group titles in the chat list and headers. |
| Profile pictures | Blurs avatars in the chat list, chat headers, and inside group chats. |
| Media preview | Blurs photos, videos, voice notes, stickers, documents, and link previews. Timestamps stay readable. |
| Text input | Blurs draft text in the message composer. |
| Hover to reveal | Clears the blur on hover after a configurable delay (`0.0` to `2.0` s). |
| Lock screen | Covers WhatsApp Web on `Alt + L` or after `1` to `120` minutes of inactivity. Optional password, stored as a SHA-256 hash. |
| Toolbar status dot | Green corner dot on the toolbar icon when any blur is active, red when all blurs are off. |

## Keyboard shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + X` | Toggle **All messages in chat** blur |
| `Alt + L` | Lock WhatsApp Web, or unlock it when no password is set |

Shortcuts can be changed at `chrome://extensions/shortcuts`.

## Installation

1. Clone the repository, or download `veiln1ty-v1.0-cws.zip` from [Releases](https://github.com/aVan1ty/Veiln1ty/releases) and extract it:
   ```bash
   git clone https://github.com/aVan1ty/Veiln1ty.git
   ```
2. Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the folder that contains `manifest.json`.
5. Open [web.whatsapp.com](https://web.whatsapp.com), or reload the tab if it was already open.

## Settings

Open the gear icon in the popup to adjust:

- Blur strength, from `3px` to `15px`.
- Reveal delay on hover, from `0.0` to `2.0` seconds.
- Lock screen password (optional).

## Privacy and permissions

- Requests only the `storage` permission, used to save preferences in `chrome.storage.sync`.
- The content script runs only on `https://web.whatsapp.com/*`.
- No tracking, no analytics, and no network requests. Chat content never leaves the page.

## License

Released under the MIT License. See [LICENSE](LICENSE).

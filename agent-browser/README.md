# agent-browser (beta)

A browser nobody sits at, for agents. It starts headless Chromium with the Lesson maker extension, opens a page, switches auto mode on and prints the
6-digit code. A chat then uses the usual PageLens tools on it (`remote_labels`, `remote_press`, `remote_type`, `remote_drag`, `remote_keys`,
`remote_goto`, `remote_capture`, `remote_app`), exactly as with a person's browser.

## Run

```
node agent-browser/launch.js --url https://example.com --server https://<your PageLens> --key <team key> --act --debug --minutes 60
```

- `--act` is the operator's tick for pressing and typing; `--debug` is the tick for debugger mode (real clicks, drag, keys). Without them the chat can only read and capture.
- `--chromium /usr/bin/chromium` on the Pi (or env `CHROMIUM_PATH`); `--profile <dir>` keeps logins between runs (default `agent-browser/.profile`); `--visible` shows the window (needs a screen).
- Env alternatives: `PAGELENS_URL`, `PAGELENS_TEAM_KEY`, `AB_URL`; `CHROME_ARGS` adds Chromium flags, separated by `;`.
- Prints `CODE 123456 ...`; give the code to the chat. Ctrl+C (or SIGTERM) stops it. The session ends by itself after `--minutes`.

## How it differs from the installed extension

- The launcher runs a **copy** of the extension (`agent-browser/.extension`, made at each start) with all-sites access, because nobody can click the toolbar icon here and Chrome allows screenshots only after that click or with all-sites access. The extension people install is not changed.
- Sites: the site list still decides where the panel loads by itself and where `remote_goto` may go; any other page is injected by the launcher. Mail, bank and password sites stay blocked.
- Every safeguard stays: the block list, 150 presses, 20 typed texts, 20 page changes, the session time.
- The profile can hold logins: keep `agent-browser/.profile` private, and use accounts you are willing to let an agent use.

## On the Pi

`apt install chromium` (or `chromium-browser`), `npm install`, then run as above, for example from a systemd service. Playwright drives the system Chromium through `--chromium`; nothing is downloaded. One headless Chromium needs roughly 300-600 MB of memory.

## Status

- Tested on x86 Linux with headless Chromium 1243 and a mock PageLens server: start, arm, labels, press (real click), drag, keys. **Not yet run on the Pi.**
- Not built: file upload, screenshots of background tabs, several tabs at once.

## Lightpanda (not built yet)

Lightpanda is a light headless browser made for agents (no rendering, driven over CDP). It cannot load Chrome extensions and has no layout or screenshots, so the extension cannot run in it. A Lightpanda backend would be a second driver: connect over CDP, inject the same content scripts with a small `chrome.*` stand-in, and support the text side only (labels, press by DOM click, type, goto, page text), with no capture, no drag by position and no `isShown` checks that need layout. Worth trying on the Pi for cheap reading and form filling; Chromium stays the one for anything visual.

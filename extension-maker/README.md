# מכין השיעורים (Lesson Maker), Chrome and Edge extension for the team

For the team that builds lessons for the kids. On NotebookLM (`notebooklm.google.com`, `notebook.google.com`) and the Gemini chat app (`gemini.google.com/app`) you
**mark a button**, write a note, and **save the screen** to PageLens. The saved picture has the yellow frame on the
marked button. Later, in a chat, Claude reads the saved screens and builds the lesson (see `docs/lesson-maker.md`).

**AI sites (0.11.0):** the panel and auto mode load on Copilot, Perplexity, Grok, Meta AI, Mistral, DeepSeek, Poe, AI Studio, Google Labs, Midjourney, Canva, Firefly, Leonardo, Ideogram, Runway, Sora, HeyGen, ElevenLabs, Suno, Gamma, Notion, Grammarly, DeepL, Lovable, Bolt, v0, Replit, Cursor and GitHub Copilot (`github.com/copilot` only, not the rest of GitHub; the list is the `matches` in `manifest.json`; `background.js` reads it from there). With "allow pressing and typing" ticked, `remote_type` also types in the **prompt box** of ChatGPT, Claude, Copilot, Perplexity, Grok, Mistral, DeepSeek, Poe, Meta AI, AI Studio, Midjourney, Canva, Gamma, Firefly, Leonardo, Ideogram, Runway, Sora, HeyGen, ElevenLabs, Suno, Lovable, Bolt, v0, Replit, Cursor, GitHub Copilot and DeepL (its source box). Notion and Grammarly too, but there the text is **added at the end**, never replacing what is there. The boxes are found in `content/prompt.js`: a selector for the big sites, otherwise "the only text box on the page"; with more than one the answer lists their names and nothing is typed. Code editors (CodeMirror, Monaco, Ace) are never a prompt box. No typing on solisale.com and Scratch.

**`autoStart` (0.16.1):** a message only this extension's own worker can send to a page, used by `agent-browser/` (headless Chromium for agents, see its README): it makes the ticks the operator chose at launch and starts auto mode without a click, and answers with the code.

**Debugger mode (0.16.0):** a second tick in the panel, shown after "allow pressing and typing", off by default and chosen for each auto-mode session. When on, the background attaches Chrome's debugging channel (`chrome.debugger`, `debug.js`) to that tab and Chrome shows its own bar "… is debugging this browser" until auto mode ends or the author closes the bar. Presses and double clicks then become real, trusted mouse events (`isTrusted: true`) at the middle of the element, and two tools appear: `remote_drag` (pick up one named thing, move in 12 steps, drop on another; names, `#n` or `@n`) and `remote_keys` (Enter, Tab, Escape, Backspace, Delete, Space, arrows, PageUp/Down, Home, End; letters are still typed with `remote_type`). The page script still decides what may be pressed: names, block list, 150 presses, the site list; the background only delivers the event, only on a tab the author put in debugger mode, only while that tab is in front, and never at a position the chat chose (there is no raw coordinate tool). Needs the `debugger` permission, so installing shows Chrome's "debug pages" warning. Not built: file upload (the chat cannot name a path on the author's computer) and screenshots of background tabs.

**Chips fields, email and combobox boxes (0.15.6):** typing now also finds email, url, tel and number inputs, `role=combobox` boxes and the tiny inner box of a chips field (email addresses, tags), which is only a few pixels wide until clicked. `remote_type` with `enter: true` presses Enter in the box right after typing, so each email address becomes a chip (type, Enter, type, Enter); also a step option in `remote_app`. Seen on the Play Console tester list, where the box could not be typed into. Verified on a mock chips field only: if the real field still refuses, the error lists the boxes it found.

**Radio buttons, checkboxes, switches (0.15.5):** these are not buttons, and many share one name (every question has its own "כן" and "לא"), so they could not be pressed by name. `remote_labels` now returns `choices`: each with a number `n`, its option text, the question it belongs to (`group`) and whether it is ticked. `remote_press` with `"@3"` presses that one, using the visible box around a hidden input, and answers with the new state (`checked`, `changed`). The block list checks the option's own text. Found on the Google Play Console data-safety page. The chat presses only what the author asked for: these are the author's own declarations.

**Going to another page, `remote_goto` (0.15.3):** the chat can open a full https address in the tab the author has open, only if the address is on the site list (the manifest's one list: AI sites, Clipchamp, Scratch, Teachable Machine, Sketch by Meta and the others), never mail, bank or password sites, only in the same tab, only while that tab is in front, only after the "allow pressing and typing" tick, at most 20 times per session. The page script ends when the page changes, so the background keeps the run (code, end time, counters) in session storage for that tab and the next page takes it up again; wait a few seconds, then call `remote_labels`. The extension cannot drag, draw or upload files, so on Scratch it can explain and press named controls but not build block programs.

**Clearing a box and listing boxes (0.15.2):** `remote_type` with `clear: true` empties a box like a person (select all, Delete) and types nothing; it is also a step option in `remote_app`. On AI sites, typing now clears an old draft first and, if old text is still there afterwards, clears and types again, so a draft kept by Gemini no longer piles up. When a page has several text boxes the error now lists them (`1: name | 2: name`), so the chat can pick `box`. On pages not in the AI list typing still appends (documents, editors); use `clear` first to replace.

**App maps and `remote_app` (0.15.0):** `content/apps.js` holds what the extension knows about a web app as data: its tabs, ready markers (what shows when a panel has loaded), and ready-made actions made of steps (`tab`, `press`, `pressLike` a name that holds some words, `icon` by hint, `dblclick`, `type`, `waitFor`, `wait`). `content/runner.js` runs them one step after another through the same press and type rules as `remote_press` (the tick, the block list, 150 presses) and stops at the first step that fails. The chat calls them with one tool, `remote_app`: action `actions` lists what this page can do (and which actions are `verified`), `learn` walks every tab and returns its names and unnamed controls with hints (the data for a new action or a new map), and a list of `steps` runs your own sequence. Anything in the map's `askFirst` list (Clipchamp: Export) needs `confirmed: true`, which the chat sets only after the author says yes. A new app is a new entry in `apps.js`. Written for Clipchamp (Hebrew UI, `app.clipchamp.com`); `verified: false` actions were written from the screen and have not been run yet.

**Editors and apps (0.14.0):** `remote_labels` now also returns `icons`: controls that have no name (icon buttons, thumbnails), each with a number `n`, the page's own hint for it (icon title, test id, class) and its position. `remote_press` accepts `"#n"` for those. The hint goes through the same block list as a name (a trash can or a share icon is refused), and the numbers change when the page changes, so ask for the list again after each press (the press answer carries it). Names also come from `aria-labelledby` now. `remote_type` has an optional `box` number: on a page with several text boxes it lists them (`1: Title`, `2: Notes`) and types only when you choose one; text and search inputs count as boxes.

**Any page (0.10.0):** on a page that is not on the lists below, click the extension's 📸 icon and the panel is added to that one tab (it needs the `scripting` permission and Chrome's `activeTab`, so nothing is read before the click). It lasts until the page is loaded again or the tab closes. Auto mode there works like on the listed sites (0.13.0): it reads the page text and names and saves screens, and with the "allow pressing and typing" tick it also presses buttons by their exact name and types in the **only visible text box** of the page (text is added at the end, never replacing; several boxes: nothing is typed and their names are listed). Buttons about money or orders (pay, buy, checkout, order, subscribe, upgrade, donate, transfer, and the Hebrew words) are never pressed, besides delete, remove, share, settings, sign out and feedback. It does not work on mail, bank, password and sign-in sites (the `NEVER` list in `background.js`) or on browser pages (`chrome://`). A saved screen goes to PageLens: use it only on a clean screen. `chatgpt.com` is now on the site list (panel loads by itself; reading and capture, and, if you tick "allow pressing and typing", typing in its prompt box).

**WordPress site (0.9.0):** the panel and auto mode also load on `solisale.com` and its subdomains, to capture screens of the WP site (for example the admin or the shop). Same rules as the other sites. A WP admin page can show private data (orders, customers, keys): capture only a clean screen, because a saved screen goes to PageLens.

**Sites (0.8.0):** the panel and auto mode also load on `claude.ai`, `kidgeni.com`, `fliki.ai` and `scratch.mit.edu`, for screens of those tools. Capture and reading work there; typing stays limited to the notebook question box and the Gemini prompt box. Use it only on a clean screen: a saved screen goes to PageLens.


This extension is separate from the kids' extension (`extension/`). The kids' one has no upload code and no keys.

## Install (team computers)

1. Get the `extension-maker` folder (Download ZIP from GitHub, or the ZIP the project owner sent).
2. Open `chrome://extensions` (Edge: `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and
   choose the `extension-maker` folder (the one with `manifest.json`).
3. Open the extension's **settings** (⚙️ in the panel, or the extension's details page) and enter:
   - the PageLens address, for example `https://pagelens.datashellv.com`
   - your **team key**: on the PageLens main page, enter the admin password and tick **Team key** before generating it
4. Press **Save**, then **Test connection**. It should say "זה מפתח צוות".

## Using it

1. Open NotebookLM and click the extension's icon (📸) in the browser toolbar. **This click is needed once per page:**
   Chrome only lets an extension take a picture of a tab after you click its icon on that tab.
2. Write the **project name** (the lesson), for example `מכירים את NotebookLM`. It is remembered.
3. For each step of the lesson:
   - press **🎯 סמן כפתור** and click the button or panel the step is about (the page does not get the click)
   - write a short **note**: what the child must do or understand
   - press **📸 שמור מסך**. The panel hides itself for the picture, so only the page and the yellow frame are saved.
4. The message "נשמר ✓ זה שלב N" confirms it. Steps are in the order you saved them.

## What is saved

On PageLens, for 30 days, then deleted automatically:

- the picture of the visible part of the tab (with the yellow frame on the marked button)
- your note, the project name and who saved it
- the marked button's name and its position in the picture
- the **names** of the buttons, inputs and panel titles visible on screen. Long texts (such as the notebook's own
  title) and typed values are left out. This list gives the exact words for the kids' lesson files.
- the page's address without the part after `?`, its title and the window size

**The picture shows whatever is on the screen.** Do not save screens that show personal information, and use test
notebooks where you can.

## Auto mode (a chat marks and saves the screens)

The button "🤖 מצב אוטומטי" in the panel lets a chat (Claude with the PageLens connector and a **team** key) ask this page for
to mark and save screens (`remote_labels`, `remote_capture`) and to read the page text (`remote_text`). By default it **never clicks
or types**: you open each screen. If you tick **"גם ללחוץ על כפתורים ולהקליד בתיבת השאלה"** before starting, the chat may also
press one button at a time (`remote_press`) and type in the question box (`remote_type`), with the limits below.

- You turn it on each time. A red banner at the top shows a 6-digit **code**, the time left and a stop button.
- Tell the chat the code. Without it nothing works, and the code only lives while auto mode is on.
- It stops by itself after the time you pick in the panel (15 minutes to 4 hours, default 30; the server enforces it too, cap `REMOTE_MAX_MINUTES`, default 240), when you press stop, or when you close the tab.
- It works only while the notebook tab is in front; the picture is refused if another tab is in front.
- Before it starts, it tries one picture to be sure Chrome allows it. If not, click the 📸 icon in the toolbar once and retry.
- `remote_text({ code, find? })` returns the text of the page (up to 100,000 characters) and its headings. It is private content: it only goes to the chat that has the code.
- With the tick (the banner shows "✋ לחיצה והקלדה מותרות"): `remote_press({ code, name })` presses one button by its **exact** name (30 per session)
  and returns the names on screen afterwards. `remote_type({ code, text })` types up to 500 characters into the notebook's question box
  (`התיבה להזנת שאילתה`) or the Gemini app's prompt box (`כאן מזינים פרומפט ל-Gemini`) and nothing else (20 per session). Sending is a press of `שליחה`, allowed only right after a typed text, once.
  The extension refuses these, so the author does them by hand: delete, remove, share, settings, sign out, the good/bad feedback buttons and "new notebook".
  The banner shows each press and what was typed.
- `remote_source_text({ code, text })` types up to 4000 characters into the paste-text box of the open "add source" window, and nowhere else (the window is the last open dialog and the box must be named like a paste-text box; if not found, the error lists the boxes). Flow: `remote_press` "הוספת מקור", the paste-text option, `remote_source_text`, then the window's add button. Counts toward the 20 typed texts.
- `remote_key({ code, direction: "next" | "previous", times? })` sends the Right or Left arrow (nothing else) to change the slide while a presentation is open
  (the page must show `סגירת המצגת`). Needs the tick; 60 key presses per session. The author starts the slideshow with a real click (full screen needs one).

## Permissions

`storage` (settings), `activeTab` (the picture, after you click the icon) and access to NotebookLM and the PageLens
address. The key is kept only in this browser and is sent only to the PageLens address you entered.

## Code layout

No file is longer than 200 lines. `background.js` takes the picture and uploads it; `options.*` is the settings page;
`content/` holds the panel, one file per job (`picker.js` marks the button, `labels.js` collects the names,
`actions.js` saves, `views.js` draws). Auto mode: `content/finder.js` (finds a button by name), `content/remote.js`
(the loop and the banner), `remote.js` (the calls to the server, in the service worker).

// What a chat may do on the page in auto mode, beyond marking and saving: read the page text, press a button, type in the question box.
// Pressing and typing are off unless the author ticked "allow" before starting auto mode, and they have narrow limits:
// a button is pressed only by its exact name, never one on the block list (delete, remove, share, settings, sign out, feedback, new
// notebook), typing goes only to the notebook's question box, and "send" works only right after text was typed this way.
(() => {
  const LM = (window.LessonMaker = window.LessonMaker || {});
  const s = LM.state;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const MAX_PRESSES = 150;
  const MAX_TYPED = 20;
  const MAX_TEXT = 500;
  const MAX_PAGE_TEXT = 100000;
  const BLOCKED = ['מחיק', 'מחק', 'הסר', 'שיתוף', 'שתף', 'הגדרות', 'התנתק', 'יציאה', 'יצירת notebook', 'הסיכום טוב', 'הסיכום לא טוב',
    // money and orders: pressing now works on every site, so these stay for the author's own hand
    'תשלום', 'לשלם', 'רכישה', 'קנה', 'הזמנה', 'מנוי',
    'delete', 'remove', 'share', 'settings', 'sign out', 'log out', 'feedback', 'pay', 'buy', 'purchase', 'checkout', 'order', 'subscribe', 'upgrade', 'donate', 'transfer'];
  // The question box of the notebook, and the prompt box of the Gemini app. Typing goes only to one of these.
  const QUESTION_BOXES = ['התיבה להזנת שאילתה', 'כאן מזינים פרומפט ל-Gemini'];
  const SEND_NAMES = ['שליחה', 'שליחת הודעה', 'send message', 'send prompt', 'שליחת הנחיה', 'send', 'submit', 'submit message']; // send buttons of the notebook, Gemini, ChatGPT and the other AI sites
  const findQuestionBox = () => {
    for (const name of QUESTION_BOXES) {
      const hit = LM.finder.find([name], 'element', true);
      if (!hit) continue;
      // the name may sit on a wrapper: the box to type in is the editable part inside it
      const el = hit.el.matches('textarea,input,[contenteditable=true],[contenteditable=plaintext-only],[role=textbox]')
        ? hit.el : hit.el.querySelector('textarea,input,[contenteditable=true],[contenteditable=plaintext-only],[role=textbox]');
      if (el) return { el };
    }
    return LM.prompt.find(); // the other AI sites: { el }, { many: [names] } or null
  };

  const off = { ok: false, error: 'Pressing and typing are off in this session. Ask the author to tick "allow pressing and typing" and start auto mode again.' };
  const noteLast = (text) => { s.remote.last = text; if (LM.remote && LM.remote.paint) LM.remote.paint(); };
  const isBlocked = (label) => BLOCKED.some((w) => label.toLowerCase().includes(w));

  // The text of the page, or of the panel that holds `find`. Headings are listed apart. Nothing is changed.
  function readText({ find }) {
    let root = document.body;
    if (find && find.length) {
      const hit = LM.finder.find(find, 'panel');
      if (!hit) return { ok: false, error: `Not found on screen: ${find.join(', ')}. Use remote_labels to see the names.` };
      root = hit.el;
    }
    const full = root.innerText || '';
    const headings = [...root.querySelectorAll('h1,h2,h3,[role=heading]')].filter(LM.util.isShown).map((e) => LM.util.clean(e.innerText)).filter(Boolean).slice(0, 80);
    return { ok: true, title: document.title.slice(0, 120), path: location.pathname, headings, text: full.slice(0, MAX_PAGE_TEXT), truncated: full.length > MAX_PAGE_TEXT };
  }

  const clickEl = (el) => {
    el.scrollIntoView({ block: 'nearest' });
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
    el.click();
  };

  // In debugger mode a press is a real mouse click at the middle of the element (the background delivers it through Chrome's debugger);
  // otherwise, or if that fails, the page script clicks it itself.
  const center = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; };
  async function click(el, double) {
    if (s.remote.debug) {
      el.scrollIntoView({ block: 'nearest' });
      await sleep(100);
      const r = await chrome.runtime.sendMessage({ type: 'remoteTrusted', kind: 'click', double, ...center(el) }).catch(() => null);
      if (r && r.ok) return;
    }
    clickEl(el);
  }

  // A control with no name, pressed by its number from remote_labels ("#3"). The page's own hint for it (icon title, test id, class)
  // goes through the same block list as a name, so a trash can or a share icon is still left for the author.
  async function pressIcon(n) {
    const el = LM.labels.iconElements()[n - 1];
    if (!el) return { ok: false, error: `No unnamed control #${n} on screen now. Use remote_labels again: the numbers change when the page changes.` };
    const hint = LM.labels.hintOf(el);
    if (isBlocked(hint) || isBlocked(hint.replace(/[-_]/g, ' ')) || /trash|bin\b|garbage/i.test(hint)) return { ok: false, error: `Control #${n} (${hint}) is on the block list. The author must press it by hand.` };
    await click(el);
    s.remote.presses++;
    noteLast(`לחיצה: #${n}`);
    await sleep(800);
    return { ok: true, pressed: `#${n}`, hint, labels: LM.labels.collectLabels(), icons: LM.labels.collectIcons() };
  }

  // A radio button, checkbox or switch, by its number from remote_labels ("@3"). Only its own option text goes through the block list.
  async function pressChoice(n) {
    const c = LM.labels.choiceElements()[n - 1];
    if (!c) return { ok: false, error: `No choice @${n} on screen now. Use remote_labels again: the numbers change when the page changes.` };
    const option = LM.labels.optionOf(c.el);
    if (isBlocked(option)) return { ok: false, error: `Choice @${n} ("${option}") is on the block list. The author must press it by hand.` };
    if (c.el.disabled || c.el.getAttribute('aria-disabled') === 'true') return { ok: false, error: `Choice @${n} is disabled right now.` };
    const was = () => (c.el.matches('input') ? c.el.checked : c.el.getAttribute('aria-checked') === 'true');
    const before = was();
    await click(c.target);
    s.remote.presses++;
    noteLast(`בחירה: @${n} ${option}`);
    await sleep(600);
    return { ok: true, pressed: `@${n}`, option, checked: was(), changed: was() !== before, choices: LM.labels.collectChoices() };
  }

  async function press({ name }) {
    if (!s.remote.act) return off;
    if (s.remote.presses >= MAX_PRESSES) return { ok: false, error: `This session reached its limit of ${MAX_PRESSES} presses.` };
    if (/^#\d{1,3}$/.test(name)) return pressIcon(Number(name.slice(1)));
    if (/^@\d{1,3}$/.test(name)) return pressChoice(Number(name.slice(1)));
    if (isBlocked(name)) return { ok: false, error: `"${name}" is on the block list (delete, remove, share, settings, sign out, feedback, new notebook). The author must press it by hand.` };
    const hit = LM.finder.find([name], 'element', true);
    if (!hit) return { ok: false, error: `No button with exactly the name "${name}" on screen. Use remote_labels to see the names.` };
    const label = LM.util.labelOf(hit.el);
    if (isBlocked(label)) return { ok: false, error: `"${label}" is on the block list. The author must press it by hand.` };
    const isSend = SEND_NAMES.includes(label.toLowerCase()) || SEND_NAMES.includes(name.toLowerCase());
    if (isSend && !(s.remote.typedAt && Date.now() - s.remote.typedAt < 120000)) return { ok: false, error: 'Send is allowed only right after remote_type put text in the question or prompt box.' };
    if (hit.el.disabled || hit.el.getAttribute('aria-disabled') === 'true') return { ok: false, error: `"${label}" is disabled right now.` };
    await click(hit.el);
    s.remote.presses++;
    if (isSend) s.remote.typedAt = 0;
    noteLast(`לחיצה: ${label}`);
    await sleep(800); // let the page react before the names are read again
    const r = hit.el.getBoundingClientRect();
    const info = { tag: hit.el.tagName.toLowerCase(), disabled: !!hit.el.disabled, ariaDisabled: hit.el.getAttribute('aria-disabled'), box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
    if (!isSend) return { ok: true, pressed: label, labels: LM.labels.collectLabels(), icons: LM.labels.collectIcons(), element: info };
    // Sending: if the text is still in the box, the click did not send it. Try the Enter key, as a person could.
    const box = findQuestionBox();
    const left = () => (box && box.el ? String(box.el.value ?? box.el.innerText ?? '').trim().length : 0);
    let sentBy = left() ? 'none' : 'click';
    if (sentBy === 'none') {
      for (const type of ['keydown', 'keypress', 'keyup']) box.el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      await sleep(800);
      sentBy = left() ? 'none' : 'enter';
    }
    return { ok: true, pressed: label, sentBy, textLeftInBox: left(), element: info, labels: LM.labels.collectLabels() };
  }

  // Types into the notebook's question box only. It does not send: that is a separate press of "שליחה".
  // Typed like a keyboard does (select what is there, insert the new text), so the page's own code notices it and wakes its buttons.
  const textOf = (el) => String(el.value ?? el.innerText ?? '').replace(/\s+/g, ' ').trim();
  // Puts the caret in the box: everything selected (the text is replaced), or at the end (the text is added, for documents).
  const aim = (el, append) => {
    el.focus();
    const field = el.matches('textarea,input');
    if (field) { try { if (append) el.setSelectionRange(el.value.length, el.value.length); else el.select(); } catch { /* email and number inputs have no caret to place */ } return; }
    document.getSelection().selectAllChildren(el);
    if (append) document.getSelection().collapseToEnd();
  };
  // Empties the box like a person: select all, Delete. Some editors (Gemini's) keep a draft that a plain replace leaves behind.
  async function clearBox(el) {
    el.focus();
    document.execCommand('selectAll', false);
    document.execCommand('delete', false);
    if (textOf(el) && el.matches('textarea,input')) { Object.getOwnPropertyDescriptor(el.matches('textarea') ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); }
    await sleep(200);
    return !textOf(el);
  }
  async function fill(el, value, append) {
    if (!append && textOf(el)) await clearBox(el);
    aim(el, append);
    const inserted = document.execCommand('insertText', false, value);
    if (!inserted && el.matches('textarea,input')) { // an older way, if the browser refused
      const proto = el.matches('textarea') ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await sleep(300); // the page may enable its buttons a moment later
    // Editors such as ChatGPT's (ProseMirror) can ignore insertText: if the text did not arrive, paste it the way a person would.
    const want = value.replace(/\s+/g, ' ').trim().slice(0, 20);
    if (want && !textOf(el).includes(want) && !el.matches('textarea,input')) {
      aim(el, append);
      const data = new DataTransfer();
      data.setData('text/plain', value);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      await sleep(300);
    }
    // Replacing must leave only the new text: if old text is still there, clear the box and type again.
    if (!append && want && textOf(el).length > value.replace(/\s+/g, ' ').trim().length + 2 && await clearBox(el)) {
      aim(el, false);
      document.execCommand('insertText', false, value);
      await sleep(300);
    }
    return want ? textOf(el).includes(want) : true;
  }

  async function type({ text, box: pick, clear, enter }) {
    if (!s.remote.act) return off;
    if (s.remote.typed >= MAX_TYPED) return { ok: false, error: `This session reached its limit of ${MAX_TYPED} typed texts.` };
    const box = findQuestionBox();
    let el = box && box.el;
    // Several boxes and none known: the chat may choose one by its number in the list (1 is the first), otherwise nothing is typed.
    if (box && box.many && pick && box.els[pick - 1]) el = box.els[pick - 1];
    else if (box && box.many) return { ok: false, error: 'This page has more than one text box. Nothing was typed. Call remote_type again with box = the number of the one you want (1 is the first). Boxes: ' + box.many.map((n, i) => `${i + 1}: ${n}`).join(' | '), boxes: box.many.map((n, i) => `${i + 1}: ${n}`) };
    if (!el) return { ok: false, error: 'No text box is on screen. Open the box you want first (typing goes to the only visible text box of the page).' };
    if (clear) { // only empties the box; nothing is typed
      const empty = await clearBox(el);
      noteLast('התיבה נוקתה');
      return empty ? { ok: true, cleared: true } : { ok: false, error: 'The box was found but could not be emptied.', textNow: textOf(el).slice(0, 60) };
    }
    const value = String(text || '').slice(0, MAX_TEXT);
    const arrived = await fill(el, value, LM.prompt.append());
    if (!arrived) return { ok: false, error: 'The box was found but the text did not arrive in it.', box: { tag: el.tagName.toLowerCase(), id: el.id, editable: el.isContentEditable, textNow: textOf(el).slice(0, 60) } };
    s.remote.typed++;
    s.remote.typedAt = Date.now();
    noteLast(`הוקלד בתיבת השאלה: ${value.slice(0, 40)}${value.length > 40 ? '…' : ''}`);
    // Enter right after typing, for chips fields (an email address becomes a chip on Enter). Only in the box just typed in.
    if (enter) {
      for (const type of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      await sleep(400);
    }
    return { ok: true, typed: value.length, entered: !!enter, boxNow: textOf(el).slice(0, 40) };
  }

  // Text for a new source: typed only into the paste-text box of the open "add source" window, never anywhere else on the page.
  // The window is the last open dialog; its box must be named like a paste-text box. If it is not found, the names of the boxes
  // in the dialog are returned, so the rule can be adjusted without guessing.
  const MAX_SOURCE_TEXT = 4000;
  const SOURCE_HINTS = ['הדבק', 'הדבקת', 'טקסט', 'paste', 'text'];
  async function typeSource({ text }) {
    if (!s.remote.act) return off;
    if (s.remote.typed >= MAX_TYPED) return { ok: false, error: `This session reached its limit of ${MAX_TYPED} typed texts.` };
    const dialogs = [...document.querySelectorAll('[role=dialog],[aria-modal=true],mat-dialog-container,.mat-mdc-dialog-container')].filter(LM.util.isShown);
    const dialog = dialogs[dialogs.length - 1];
    if (!dialog) return { ok: false, error: 'No window is open. Press "הוספת מקור" and the paste-text option first.' };
    const boxes = [...dialog.querySelectorAll('textarea,input:not([type=checkbox]):not([type=radio]):not([type=file]),[contenteditable=true],[role=textbox]')].filter(LM.util.isShown);
    const nameOf = (el) => LM.util.labelOf(el) + ' ' + (el.getAttribute('placeholder') || '');
    const hits = boxes.filter((el) => SOURCE_HINTS.some((w) => nameOf(el).toLowerCase().includes(w)));
    if (hits.length !== 1) return { ok: false, error: hits.length ? 'More than one paste-text box in the window.' : 'No paste-text box found in the open window.', boxes: boxes.map(nameOf).map((n) => LM.util.clean(n)).slice(0, 10) };
    const value = String(text || '').slice(0, MAX_SOURCE_TEXT);
    await fill(hits[0], value);
    s.remote.typed++;
    noteLast(`הוקלד מקור: ${value.slice(0, 40)}${value.length > 40 ? '…' : ''}`);
    return { ok: true, typed: value.length };
  }

  // Arrow keys only, and only while a presentation is open on screen (its "close" button is there). A slideshow changes slide on
  // these keys, and a chat cannot press them by hand. No other key can be sent.
  const KEYS = { next: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 }, previous: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 } };
  const MAX_KEYS = 60;
  async function pressKey({ direction, times }) {
    if (!s.remote.act) return off;
    const k = KEYS[direction];
    if (!k) return { ok: false, error: 'direction must be "next" or "previous"' };
    if (!LM.finder.find(['סגירת המצגת'], 'element', true)) return { ok: false, error: 'Arrow keys work only while a presentation is open (the page must show "סגירת המצגת").' };
    const n = Math.min(Math.max(Number(times) || 1, 1), 5);
    if ((s.remote.keys || 0) + n > MAX_KEYS) return { ok: false, error: `This session reached its limit of ${MAX_KEYS} arrow key presses.` };
    const target = document.activeElement || document.body;
    for (let i = 0; i < n; i++) {
      for (const type of ['keydown', 'keyup']) {
        target.dispatchEvent(new KeyboardEvent(type, { ...k, which: k.keyCode, bubbles: true, cancelable: true, composed: true }));
      }
      await sleep(500);
    }
    s.remote.keys = (s.remote.keys || 0) + n;
    noteLast(`חץ: ${direction === 'next' ? 'הבא' : 'הקודם'} ×${n}`);
    return { ok: true, key: k.key, times: n };
  }

  // A double click, on a named control or an unnamed one ("#3"): how editors open an item for editing (a text on a video preview).
  async function dblclick({ name }) {
    if (!s.remote.act) return off;
    if (s.remote.presses >= MAX_PRESSES) return { ok: false, error: `This session reached its limit of ${MAX_PRESSES} presses.` };
    const icon = /^#(\d{1,3})$/.exec(name);
    let el; let label;
    if (icon) { el = LM.labels.iconElements()[Number(icon[1]) - 1]; label = el ? LM.labels.hintOf(el) : ''; } else { const hit = LM.finder.find([name], 'element', true); el = hit && hit.el; label = el ? LM.util.labelOf(el) : ''; }
    if (!el) return { ok: false, error: `Nothing to double-click: ${name}` };
    if (isBlocked(label) || isBlocked(name) || /trash|bin\b|garbage/i.test(label)) return { ok: false, error: `"${label || name}" is on the block list. The author must do it by hand.` };
    if (s.remote.debug) await click(el, true);
    else {
    el.scrollIntoView({ block: 'nearest' });
    for (const n of [1, 2]) for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, detail: n }));
    el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window, detail: 2 }));
    }
    s.remote.presses++;
    noteLast(`לחיצה כפולה: ${label || name}`);
    await sleep(500);
    return { ok: true, doubleClicked: name };
  }

  // Debugger mode only. Drag one named thing onto another (blocks in Scratch, a clip on a timeline): both by name, "#n" or "@n".
  function resolve(name) {
    const icon = /^#(\d{1,3})$/.exec(name); const choice = /^@(\d{1,3})$/.exec(name);
    if (icon) { const el = LM.labels.iconElements()[Number(icon[1]) - 1]; return el && { el, label: LM.labels.hintOf(el) }; }
    if (choice) { const c = LM.labels.choiceElements()[Number(choice[1]) - 1]; return c && { el: c.target, label: LM.labels.optionOf(c.el) }; }
    const hit = LM.finder.find([name], 'element', true);
    return hit && { el: hit.el, label: LM.util.labelOf(hit.el) };
  }
  async function drag({ from, to }) {
    if (!s.remote.act) return off;
    if (!s.remote.debug) return { ok: false, error: 'Dragging needs debugger mode. Ask the author to tick "debugger mode" and start auto mode again.' };
    if (s.remote.presses >= MAX_PRESSES) return { ok: false, error: `This session reached its limit of ${MAX_PRESSES} presses.` };
    const a = resolve(from); const b = resolve(to);
    if (!a) return { ok: false, error: `Nothing to drag: ${from}` };
    if (!b) return { ok: false, error: `Nowhere to drop: ${to}` };
    for (const x of [a.label, from, b.label, to]) if (isBlocked(x) || /trash|bin\b|garbage/i.test(x)) return { ok: false, error: `"${x}" is on the block list. The author must do it by hand.` };
    a.el.scrollIntoView({ block: 'nearest' }); b.el.scrollIntoView({ block: 'nearest' });
    await sleep(100);
    const p = center(a.el); const q = center(b.el);
    const r = await chrome.runtime.sendMessage({ type: 'remoteTrusted', kind: 'drag', x: p.x, y: p.y, x2: q.x, y2: q.y }).catch(() => null);
    if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'The drag was not delivered.' };
    s.remote.presses++;
    noteLast(`גרירה: ${a.label || from} ← ${b.label || to}`);
    await sleep(600);
    return { ok: true, dragged: from, to, labels: LM.labels.collectLabels(), icons: LM.labels.collectIcons() };
  }

  // Debugger mode only: a real key press (Enter, Tab, Escape, arrows, Backspace, Delete, PageUp/Down, Home, End, Space).
  async function keys({ key, times }) {
    if (!s.remote.act) return off;
    if (!s.remote.debug) return { ok: false, error: 'Key presses need debugger mode. Ask the author to tick "debugger mode" and start auto mode again.' };
    if (s.remote.presses >= MAX_PRESSES) return { ok: false, error: `This session reached its limit of ${MAX_PRESSES} presses.` };
    const r = await chrome.runtime.sendMessage({ type: 'remoteTrusted', kind: 'key', key, times }).catch(() => null);
    if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'The key was not delivered.' };
    s.remote.presses++;
    noteLast(`מקש: ${key}`);
    await sleep(400);
    return { ok: true, key, times: times || 1 };
  }

  LM.act = { readText, press, dblclick, drag, keys, type, typeSource, pressKey, MAX_PRESSES };
})();

// The names of the controls and panel titles visible on screen. Names only: long texts (the notebook's
// own words) are left out, and so are typed values; inputs contribute only their placeholder or label.
(() => {
  const LM = (window.LessonMaker = window.LessonMaker || {});
  const { clean, isShown } = LM.util;

  const CONTROLS = 'button,[role=button],[role=tab],[role=menuitem],[role=link],a[href],input,textarea,select,[aria-label]';

  function collectLabels() {
    const seen = new Set();
    const out = [];
    const add = (text, max) => {
      const t = clean(text);
      if (t && t.length <= max && !seen.has(t) && out.length < 120) { seen.add(t); out.push(t); }
    };
    for (const el of document.body.querySelectorAll(CONTROLS)) {
      if (LM.ui.host.contains(el) || !isShown(el)) continue;
      const isField = el.matches('input,textarea,select');
      add(el.getAttribute('aria-label') || LM.util.labelledBy(el) || el.getAttribute('placeholder') || el.getAttribute('title') || (isField ? '' : el.innerText), 40);
    }
    // Panel titles are short headings; a long heading is the notebook's own title, so it is skipped.
    for (const el of document.body.querySelectorAll('h1,h2,h3,[role=heading]')) {
      if (isShown(el) && !LM.ui.host.contains(el)) add(el.innerText, 24);
    }
    return out;
  }

  // Controls with no name at all (icon buttons, thumbnails): numbered in page order, so a chat can press "#3". The hint says what the page
  // itself calls it (icon title, test id, class), which helps to tell a plus from a trash can. Small things only: icons, not panels.
  const UNNAMED = 'button,[role=button],[role=tab],[role=menuitem],[role=checkbox],[role=switch],[tabindex]:not([tabindex="-1"]),[draggable=true]';
  const hasName = (el) => !!clean(el.getAttribute('aria-label') || LM.util.labelledBy(el) || el.getAttribute('title') || el.innerText);
  function iconElements() {
    return [...document.body.querySelectorAll(UNNAMED)].filter((el) => {
      if (LM.ui.host.contains(el) || !isShown(el) || hasName(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width <= 240 && r.height <= 200;
    }).slice(0, 60);
  }
  function hintOf(el) {
    const svg = el.querySelector('svg title');
    const cls = typeof el.className === 'string' ? el.className.split(/\s+/).filter(Boolean).slice(-3).join(' ') : '';
    const use = el.querySelector('use');
    return clean([svg && svg.textContent, el.getAttribute('data-testid'), el.getAttribute('data-icon'), el.getAttribute('data-tooltip'),
      use && (use.getAttribute('href') || use.getAttribute('xlink:href')), cls].filter(Boolean).join(' | ')).slice(0, 90);
  }
  function collectIcons() {
    return iconElements().map((el, i) => {
      const r = el.getBoundingClientRect();
      const img = el.querySelector('img[alt]');
      return { n: i + 1, hint: hintOf(el), look: img ? clean(img.alt).slice(0, 40) : '', box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
    });
  }

  // Radio buttons, checkboxes and switches: many have the same name ("כן", "לא") in different questions, so they are numbered in page order with
  // the question they belong to, and a chat presses "@3". The real input is often invisible; the visible box around it is what gets pressed.
  const CHOICE = '[role=radio],[role=checkbox],[role=switch],input[type=radio],input[type=checkbox]';
  const WRAP = 'label,[role=radio],[role=checkbox],[role=switch],material-radio,mat-radio-button,mat-checkbox,material-checkbox';
  const targetOf = (el) => {
    if (isShown(el)) return el;
    const w = el.closest(WRAP);
    if (w && isShown(w)) return w;
    return el.parentElement && isShown(el.parentElement) ? el.parentElement : null;
  };
  const optionOf = (el) => {
    const lab = el.labels && el.labels[0];
    const t = el.getAttribute('aria-label') || LM.util.labelledBy(el) || (lab && lab.innerText) || (el.closest('label') || {}).innerText || el.innerText || (el.nextElementSibling && el.nextElementSibling.innerText) || el.getAttribute('value') || '';
    return clean(t).slice(0, 60);
  };
  const groupOf = (el) => {
    const g = el.closest('[role=radiogroup],fieldset,[role=group]');
    if (g) {
      const named = g.getAttribute('aria-label') || LM.util.labelledBy(g) || (g.querySelector('legend') || {}).innerText;
      if (clean(named)) return clean(named).slice(0, 100);
    }
    let cur = el;
    for (let i = 0; i < 6 && cur.parentElement; i++) {
      cur = cur.parentElement;
      const prev = cur.previousElementSibling;
      const t = prev && clean(prev.innerText);
      if (t && t.length <= 160 && !prev.matches(CHOICE) && !prev.querySelector(CHOICE)) return t.slice(0, 100);
    }
    return '';
  };
  function choiceElements() {
    const all = [...document.body.querySelectorAll(CHOICE)].filter((el) => !LM.ui.host.contains(el) && !(el.matches('input') && el.closest('[role=radio],[role=checkbox],[role=switch]')));
    return all.map((el) => ({ el, target: targetOf(el) })).filter((c) => c.target).slice(0, 80);
  }
  function collectChoices() {
    return choiceElements().map(({ el }, i) => ({ n: i + 1, option: optionOf(el), group: groupOf(el), checked: el.matches('input') ? el.checked : el.getAttribute('aria-checked') === 'true' }));
  }

  LM.labels = { collectLabels, collectIcons, iconElements, hintOf, collectChoices, choiceElements, optionOf };
})();

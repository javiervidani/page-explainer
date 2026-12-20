// Auto mode: the author turns it on, gets a 6-digit code (shown in a banner), and a chat that knows the code can ask this page for
// two things: the names on the screen, and "mark this button and save the screen". Nothing is clicked or typed.
// Safeguards: opt-in each time, the length the author picked (the server enforces it too, up to its cap), a banner with a stop button, this page only.
(() => {
  const LM = (window.LessonMaker = window.LessonMaker || {});
  const s = LM.state;
  const { h } = LM.util;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // After the extension is updated, an open tab keeps the old page script, and sendMessage then throws at once
  // (not only as a rejected promise), so both cases are caught here.
  const failed = (m, e) => {
    LM.log(`${m.type} failed: ${e.message}`);
    const stale = /context invalidated/i.test(e.message);
    return { error: stale ? 'ההרחבה עודכנה, והדף הזה עדיין ישן. רעננו את הדף (F5) ואז נסו שוב.' : `ההרחבה לא הגיבה (${String(e.message).slice(0, 60)}). נסו לרענן את הדף.` };
  };
  const send = async (m) => { try { return await chrome.runtime.sendMessage(m); } catch (e) { return failed(m, e); } };
  const MAX_GOTO = 20;
  let pendingGo = null; // set by a goto command; the page changes after its answer was sent
  let timer = null;
  let timeEl = null;
  let countEl = null;

  const two = (n) => String(n).padStart(2, '0');
  const minutes = (ms) => { const t = Math.max(0, Math.round(ms / 1000)); return t >= 3600 ? `${Math.floor(t / 3600)}:${two(Math.floor(t / 60) % 60)}:${two(t % 60)}` : `${Math.floor(t / 60)}:${two(t % 60)}`; };

  // The red bar: small, and the author can drag it by its grip (⠿) to any place; double-click the grip to send it back to the corner.
  const clamp = (v, max) => Math.min(Math.max(v, 4), Math.max(max, 4));
  function placeBanner() {
    const b = LM.ui.banner;
    const p = s.bannerPos;
    b.style.transform = 'none';
    if (!p) { b.style.left = 'auto'; b.style.top = '10px'; b.style.right = '10px'; return; }
    b.style.right = 'auto';
    b.style.left = `${clamp(p.x, innerWidth - b.offsetWidth - 4)}px`;
    b.style.top = `${clamp(p.y, innerHeight - b.offsetHeight - 4)}px`;
  }
  function dragStart(e) {
    const b = LM.ui.banner;
    const box = b.getBoundingClientRect();
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    const move = (m) => { s.bannerPos = { x: Math.round(m.clientX - dx), y: Math.round(m.clientY - dy) }; placeBanner(); };
    const end = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', end, true); LM.store.save(); };
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', end, true);
    e.preventDefault();
  }

  function buildBanner(run) {
    const b = LM.ui.banner;
    timeEl = h('b');
    countEl = h('small');
    b.textContent = '';
    b.append(
      h('span', { class: 'grip', title: 'גררו להזזה (לחיצה כפולה: חזרה לפינה)', onpointerdown: dragStart, ondblclick: () => { s.bannerPos = null; placeBanner(); LM.store.save(); } }, '⠿'),
      h('span', {}, '🔴 ', h('b', { class: 'code' }, run.code)),
      timeEl,
      countEl,
      h('button', { class: 'stop', title: 'עצור מצב אוטומטי', onclick: () => stop('המצב האוטומטי נעצר.') }, '⏹'),
    );
    b.hidden = false;
    placeBanner();
  }

  function paint() {
    if (!s.remote) return;
    timeEl.textContent = document.hidden ? `${minutes(s.remote.until - Date.now())} (הלשונית ברקע)` : minutes(s.remote.until - Date.now());
    const r = s.remote;
    countEl.textContent = [r.count ? `${r.count} בקשות` : '', r.act ? `✋ לחיצה והקלדה מותרות (${r.presses} לחיצות)` : '', r.last].filter(Boolean).join(' · ');
  }

  // Starts the loop of a run that was begun on the page before (after a goto). The server keeps the code, so nothing is asked.
  async function resume() {
    if (s.remote) return;
    const r = await send({ type: 'remoteResume' });
    if (!r || !r.run) return;
    const run = (s.remote = { ...r.run, act: true, debug: !!r.run.debug, typedAt: 0, last: 'עברנו לדף חדש' });
    buildBanner(run);
    paint();
    timer = setInterval(() => (Date.now() >= run.until ? stop(`עבר הזמן שבחרתם (${run.minutes} דקות), המצב האוטומטי נעצר.`) : paint()), 1000);
    loop(run);
  }

  async function start() {
    if (s.remote || s.busy) return;
    LM.actions.setStatus('מפעיל מצב אוטומטי...');
    LM.views.render();
    LM.log('auto mode: start pressed');
    const r = await send({ type: 'remoteArm', minutes: s.minutes, debug: s.allowAct && s.allowDebug });
    LM.log(r.code ? 'auto mode: armed' : `auto mode: not armed, ${r.error || 'no answer'}`);
    if (!r || !r.code) {
      LM.actions.setStatus((r && r.error) || 'לא הצלחתי להפעיל.', 'bad');
      return LM.views.render();
    }
    const run = (s.remote = { minutes: s.minutes, code: r.code, until: r.armedUntil, count: 0, act: s.allowAct, debug: !!r.debug, presses: 0, typed: 0, typedAt: 0, last: '' });
    buildBanner(run);
    paint();
    timer = setInterval(() => (Date.now() >= run.until ? stop(`עבר הזמן שבחרתם (${run.minutes} דקות), המצב האוטומטי נעצר.`) : paint()), 1000);
    LM.actions.setStatus('');
    LM.views.render();
    loop(run);
  }

  function stop(why) {
    const run = s.remote;
    if (!run) return;
    s.remote = null;
    clearInterval(timer);
    LM.ui.banner.hidden = true;
    send({ type: 'remoteStop', code: run.code });
    LM.actions.setStatus(why || 'המצב האוטומטי נעצר.');
    LM.picker.placeFrame();
    LM.views.render();
  }

  async function loop(run) {
    while (s.remote === run) {
      const r = await send({ type: 'remoteNext', code: run.code });
      if (s.remote !== run) return;
      if (r.gone || r.fatal) return stop(r.fatal ? r.error : 'המצב האוטומטי הסתיים בשרת.');
      if (r.error) { await sleep(3000); continue; }
      if (r.command) {
        const result = await handle(r.command);
        run.count++;
        paint();
        await send({ type: 'remoteResult', code: run.code, id: r.command.id, result });
        if (pendingGo) { const to = pendingGo; pendingGo = null; await send({ type: 'remoteNavigate', url: to }); await sleep(8000); } // the page ends here
      }
    }
  }

  async function handle(cmd) {
    if (document.hidden) return { ok: false, error: 'הלשונית של המחברת ברקע. בקשו מהכותב להעביר אותה לחזית.' };
    if (cmd.type === 'labels') return { ok: true, labels: LM.labels.collectLabels(), icons: LM.labels.collectIcons(), choices: LM.labels.collectChoices(), page: location.hostname };
    if (cmd.type === 'capture') return captureAll(cmd.args);
    if (cmd.type === 'text') return LM.act.readText(cmd.args);
    if (cmd.type === 'press') return LM.act.press(cmd.args);
    if (cmd.type === 'type') return LM.act.type(cmd.args);
    if (cmd.type === 'key') return LM.act.pressKey(cmd.args);
    if (cmd.type === 'app') return LM.runner.run(cmd.args);
    if (cmd.type === 'goto') return go(cmd.args);
    if (cmd.type === 'drag') return LM.act.drag(cmd.args);
    if (cmd.type === 'keys') return LM.act.keys(cmd.args);
    if (cmd.type === 'sourcetext') return LM.act.typeSource(cmd.args);
    return { ok: false, error: 'unknown command' };
  }

  // Opens another page of a listed site in this tab (the background checks the list). Needs the author's tick, like pressing.
  async function go({ url }) {
    if (!s.remote.act) return { ok: false, error: 'Going to another page is off in this session. Ask the author to tick "allow pressing and typing" and start auto mode again.' };
    if ((s.remote.gotos || 0) >= MAX_GOTO) return { ok: false, error: `This session reached its limit of ${MAX_GOTO} page changes.` };
    const run = s.remote;
    const r = await send({ type: 'remoteGoto', url, run: { minutes: run.minutes, code: run.code, until: run.until, count: run.count + 1, presses: run.presses, typed: run.typed, gotos: (run.gotos || 0) + 1 } });
    if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'The extension could not open that address.' };
    run.gotos = (run.gotos || 0) + 1;
    pendingGo = r.url;
    return { ok: true, going: r.url, note: 'The page is changing. Wait a few seconds, then call remote_labels to see the new page.' };
  }

  // One or more pictures of the open screen, each with its own frame. A shot that fails says why; the others are still saved.
  async function captureAll({ project, shots }) {
    const out = [];
    for (const shot of shots) out.push(await capture({ ...shot, project }));
    return { ok: out.every((x) => x.ok), shots: out };
  }

  // Marks the named button (or panel) with the yellow frame, takes the picture, puts everything back as it was.
  async function capture({ find, scope, note, project, crop }) {
    if (s.busy) return { ok: false, error: 'The author is saving a screen right now. Try again in a moment.' };
    const found = LM.finder.find(find, scope);
    if (!found) return { ok: false, error: `Not found on screen: ${find.join(', ')}. Use remote_labels to see the names.` };
    const before = { target: s.target, label: s.targetLabel };
    found.el.scrollIntoView({ block: 'nearest' });
    s.target = found.el;
    s.targetLabel = scope === 'panel' ? found.name : LM.util.labelOf(found.el); // a panel has no name of its own (it was "div")
    LM.picker.placeFrame();
    await sleep(150);
    const r = await LM.actions.takePicture({ project, note, target: s.target, targetLabel: s.targetLabel, crop: crop ? LM.finder.cropBox(found.el) : null });
    const marked = s.targetLabel;
    s.target = before.target;
    s.targetLabel = before.label;
    LM.picker.placeFrame();
    return r && r.ok ? { ok: true, id: r.id, marked } : { ok: false, error: (r && r.error) || 'The extension could not save the screen.' };
  }

  LM.remote = { start, stop, paint, resume };
})();

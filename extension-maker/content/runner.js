// Runs an app action (see apps.js) or a list of steps, one step after another, through the same press and type rules as a chat's own
// remote_press and remote_type: the author's tick, the block list, the limits. It stops at the first step that fails and says which.
(() => {
  const LM = (window.LessonMaker = window.LessonMaker || {});
  const s = LM.state;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const MAX_STEPS = 20;
  const fill = (v, args) => String(v).replace(/\{(\w+)\}/g, (_, k) => (args[k] === undefined ? '' : args[k]));

  async function waitFor(words, ms = 6000) {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (LM.finder.findLike(words)) return true; await sleep(250); }
    return false;
  }

  async function step(st, app, args, confirmed) {
    if (st.wait !== undefined) { await sleep(Math.min(Number(st.wait) || 0, 3000)); return { ok: true }; }
    if (st.waitFor) return (await waitFor(st.waitFor.map((w) => fill(w, args)))) ? { ok: true } : { ok: false, error: `Did not appear: ${st.waitFor.join(' ')}` };
    if (st.tab) {
      const key = fill(st.tab, args);
      const name = (app && app.tabs[key]) || key;
      const r = await LM.act.press({ name });
      if (!r.ok) return r;
      const marker = app && app.ready && app.ready[key];
      return marker && !(await waitFor(marker)) ? { ok: false, error: `The ${key} tab did not finish loading` } : { ok: true };
    }
    if (st.press !== undefined || st.pressLike) {
      let name;
      if (st.press !== undefined) name = fill(st.press, args);
      else { const hit = LM.finder.findLike(st.pressLike.map((w) => fill(w, args))); if (!hit) return { ok: false, error: `No control with: ${st.pressLike.map((w) => fill(w, args)).join(' + ')}` }; name = hit.label; }
      if (app && app.askFirst && app.askFirst.includes(name) && !confirmed) return { ok: false, error: `"${name}" needs the author's OK first. Ask them, then run again with confirmed true.` };
      return LM.act.press({ name });
    }
    if (st.icon) {
      const list = LM.labels.iconElements();
      const n = st.icon.n || list.findIndex((el) => LM.labels.hintOf(el).toLowerCase().includes(String(st.icon.hint || '').toLowerCase())) + 1;
      if (!n) return { ok: false, error: `No unnamed control with the hint "${st.icon.hint}". Use remote_labels (icons) or action learn to see the hints.` };
      return LM.act.press({ name: `#${n}` });
    }
    if (st.dblclick) return LM.act.dblclick({ name: fill(st.dblclick, args) });
    if (st.type !== undefined) return LM.act.type({ text: fill(st.type, args), box: st.box, clear: st.clear, enter: st.enter });
    return { ok: false, error: 'unknown step' };
  }

  // Walks every tab of the app and returns what each one holds: the names and unnamed controls (with hints). The data for a map.
  async function learn(app) {
    const out = {};
    for (const key of Object.keys(app.tabs)) {
      const r = await step({ tab: key }, app, {}, false);
      if (!r.ok) { out[key] = { error: r.error }; continue; }
      out[key] = { labels: LM.labels.collectLabels(), icons: LM.labels.collectIcons() };
    }
    await step({ tab: Object.keys(app.tabs)[0] }, app, {}, false);
    return { ok: true, learned: out };
  }

  async function run({ app: appName, action, args = {}, steps, confirmed }) {
    const found = appName ? [appName, LM.apps[appName]] : LM.apps.forHost(location.hostname);
    const app = found && found[1];
    if (action === 'actions') return app ? { ok: true, app: found[0], tabs: Object.keys(app.tabs), actions: Object.fromEntries(Object.entries(app.actions).map(([k, a]) => [k, { about: a.about, args: a.args, verified: a.verified }])) } : { ok: false, error: 'No map for this page. Send steps instead.' };
    if (!s.remote.act) return { ok: false, error: 'Pressing and typing are off in this session. Ask the author to tick "allow pressing and typing" and start auto mode again.' };
    if (action === 'learn') return app ? learn(app) : { ok: false, error: 'No map for this page, so there are no tabs to walk. Use remote_labels on each screen.' };
    let list = steps;
    if (!list) {
      const a = app && app.actions[action];
      if (!a) return { ok: false, error: `Unknown action "${action}". Run action "actions" to list them.` };
      list = a.steps;
    }
    if (list.length > MAX_STEPS) return { ok: false, error: `At most ${MAX_STEPS} steps.` };
    const log = [];
    for (let i = 0; i < list.length; i++) {
      const r = await step(list[i], app, args, confirmed === true);
      log.push({ step: i + 1, ok: !!r.ok, ...(r.ok ? {} : { error: r.error }) });
      if (!r.ok) return { ok: false, failedAt: i + 1, error: r.error, log, labels: LM.labels.collectLabels(), icons: LM.labels.collectIcons() };
    }
    return { ok: true, done: list.length, log, labels: LM.labels.collectLabels(), icons: LM.labels.collectIcons() };
  }

  LM.runner = { run };
})();

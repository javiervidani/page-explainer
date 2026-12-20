// Start-up: put the maker on the page, listen for the toolbar button, load the remembered settings.
(() => {
  const LM = window.LessonMaker;
  if (LM.started) return; // never start twice in one page
  LM.started = true;

  const { ui, state } = LM;
  ui.root.append(ui.spot, ui.launcher, ui.panel, ui.banner);
  document.documentElement.append(ui.host);

  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg && msg.type === 'toggle') LM.actions.setOpen(!state.open);
    if (msg && msg.type === 'retryArm') { LM.actions.setOpen(true); LM.remote.start(); }
    // For a browser nobody sits at (agent-browser on the Pi): the launcher, which is the operator, makes the ticks and starts auto mode.
    // Only this extension's own worker can send it; a page cannot.
    if (msg && msg.type === 'autoStart' && !sender.tab) {
      state.allowAct = !!msg.act;
      state.allowDebug = !!msg.act && !!msg.debug;
      if (msg.minutes) state.minutes = Math.min(Math.max(Number(msg.minutes) || 30, 1), 240);
      LM.remote.start().then(() => reply({ code: state.remote ? state.remote.code : '', error: state.remote ? '' : state.status }));
      return true;
    }
  });
  setInterval(LM.picker.placeFrame, 250);
  addEventListener('resize', LM.picker.placeFrame);
  addEventListener('scroll', LM.picker.placeFrame, true);

  LM.store.load().then(() => { LM.views.render(); LM.remote.resume(); });
})();

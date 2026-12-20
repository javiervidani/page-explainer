// What the maker panel shows now, and the few settings it remembers on this computer.
(() => {
  const LM = (window.LessonMaker = window.LessonMaker || {});

  LM.state = {
    open: false,
    side: 'right',     // the kids' helper lives at the bottom left, so this one starts on the right
    project: '',
    note: '',
    picking: false,    // waiting for a click on the button to mark
    hover: null,       // element under the cursor while picking
    target: null,      // the marked element
    targetLabel: '',
    busy: false,
    remote: null,      // auto mode: { code, until, count, act, presses, typed, last } while it is on
    minutes: 30,       // how long the next auto mode lasts (the author's choice, kept on this computer)
    bannerPos: null,   // { x, y } where the author dragged the red bar, or null for the corner
    allowAct: false,   // the author's tick for the next auto mode: the chat may press buttons and type in the question box
    allowDebug: false, // debugger mode for the next auto mode: real clicks, keys and drag (Chrome shows its own bar)
    status: '',
    statusKind: '',    // 'ok' or 'bad'
  };

  LM.store = {
    save() {
      const s = LM.state;
      try { chrome.storage.local.set({ project: s.project, side: s.side, minutes: s.minutes, bannerPos: s.bannerPos }); } catch { /* optional */ }
    },
    async load() {
      const s = LM.state;
      try {
        const saved = await chrome.storage.local.get(['project', 'side', 'minutes', 'bannerPos']);
        s.project = saved.project || '';
        s.side = saved.side === 'left' ? 'left' : 'right';
        s.minutes = [15, 30, 60, 120, 240].includes(saved.minutes) ? saved.minutes : 30;
        s.bannerPos = saved.bannerPos && Number.isFinite(saved.bannerPos.x) && Number.isFinite(saved.bannerPos.y) ? saved.bannerPos : null;
      } catch { /* start fresh */ }
    },
  };
})();

// Draws the maker panel.
(() => {
  const LM = (window.LessonMaker = window.LessonMaker || {});
  const { h } = LM.util;
  const a = LM.actions;

  function render() {
    const s = LM.state;
    const { panel, launcher } = LM.ui;
    panel.textContent = '';
    launcher.hidden = s.open;
    panel.hidden = !s.open;
    if (!s.open) { LM.picker.placeFrame(); return; }
    panel.className = `panel ${s.side}`;

    panel.append(h('div', { class: 'head' },
      h('span', { class: 'title' }, '📸 מכין השיעורים'),
      h('button', { class: 'icon', title: 'הגדרות', 'aria-label': 'הגדרות', onclick: () => a.openSettings() }, '⚙️'),
      h('button', { class: 'icon', title: 'להזיז לצד השני', 'aria-label': 'להזיז לצד השני', onclick: () => a.toggleSide() }, '↔️'),
      h('button', { class: 'icon', title: 'לסגור', 'aria-label': 'לסגור', onclick: () => a.setOpen(false) }, '✖️'),
    ));

    panel.append(h('label', { for: 'lm-project' }, 'שם הפרויקט (השיעור)'));
    panel.append(h('input', {
      id: 'lm-project', value: s.project, placeholder: 'למשל: מכירים את NotebookLM',
      oninput: (e) => { s.project = e.target.value; LM.store.save(); },
    }));

    panel.append(h('label', { for: 'lm-note' }, 'הערה לשלב הזה'));
    panel.append(h('textarea', {
      id: 'lm-note', value: s.note, placeholder: 'מה הילד צריך לעשות או להבין בשלב הזה?',
      oninput: (e) => { s.note = e.target.value; },
    }));

    panel.append(h('div', { class: 'marked' }, s.target ? `🎯 סומן: "${s.targetLabel}"` : 'לא סומן כפתור (אפשר לשמור גם בלי)'));
    panel.append(h('div', { class: 'row' },
      h('button', { class: s.picking ? 'on' : '', onclick: () => a.togglePick() }, s.picking ? '✋ ביטול בחירה' : '🎯 סמן כפתור'),
      s.target ? h('button', { onclick: () => a.clearTarget() }, '🗑️ בטל סימון') : null,
    ));
    if (s.picking) panel.append(h('p', { class: 'hint' }, 'לחצו על הכפתור במסך. (Esc לביטול)'));

    panel.append(h('div', { class: 'auto' },
      h('button', { disabled: s.busy, onclick: () => (s.remote ? LM.remote.stop() : LM.remote.start()) }, s.remote ? '⏹ עצור מצב אוטומטי' : '🤖 מצב אוטומטי (שיחה מסמנת ושומרת)'),
      s.remote ? null : h('label', { class: 'tick' }, 'משך המצב האוטומטי: ',
        h('select', { onchange: (e) => { s.minutes = Number(e.target.value); LM.store.save(); } },
          ...[[15, '15 דקות'], [30, '30 דקות'], [60, 'שעה'], [120, 'שעתיים'], [240, '4 שעות']].map(([m, name]) => h('option', { value: String(m), selected: s.minutes === m }, name)))),
      s.remote ? null : h('label', { class: 'tick' },
        h('input', { type: 'checkbox', checked: s.allowAct, onchange: (e) => { s.allowAct = e.target.checked; if (!s.allowAct) s.allowDebug = false; render(); } }),
        ' גם ללחוץ על כפתורים ולהקליד בתיבת הטקסט (רק מה שביקשתי)'),
      s.remote || !s.allowAct ? null : h('label', { class: 'tick' },
        h('input', { type: 'checkbox', checked: s.allowDebug, onchange: (e) => { s.allowDebug = e.target.checked; } }),
        ' מצב דיבאג: לחיצות אמיתיות, גרירה ומקשים (כרום יציג פס "מבצעים דיבאג")'),
      s.remote ? null : h('p', { class: 'hint' }, 'מאפשר לשיחה עם Claude לבקש ממני לבחור כפתור ולשמור את המסך. בלי ללחוץ ובלי להקליד, אלא אם סימנתם למעלה. עד הזמן שבחרתם, ותראו כאן למעלה פס אדום עם כפתור עצירה.'),
    ));
    panel.append(h('button', { class: 'icon', title: 'להעתיק יומן תקלות', onclick: () => LM.logCopy() }, '📋 יומן'));
    panel.append(h('button', { class: 'save', disabled: s.busy, onclick: () => a.save() }, s.busy ? 'שומר...' : '📸 שמור מסך'));
    if (s.status) panel.append(h('p', { class: `status ${s.statusKind}`, role: 'status' }, s.status));
    LM.picker.placeFrame();
  }

  LM.views = { render };
})();
